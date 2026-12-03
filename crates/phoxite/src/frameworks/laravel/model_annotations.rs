//! The `@property` tags of an Eloquent model, written to its docblock.
//!
//! The engine reads a model's columns, casts, accessors and relations
//! itself; the tags are for the tools that don't (PHPStan without Larastan,
//! Psalm, another editor). **Generate model annotations** writes
//!
//! - `@property T $column` for each column, with its cast applied,
//! - `@property-read T $accessor` for each accessor, and
//! - `@property-read T $relation` for each relation
//!
//! into the docblock of the class, which it makes when there is none. Run
//! again (**Update model annotations**), it replaces the tags of the names it
//! writes and leaves the rest of the docblock alone: the description, other
//! tags, and a `@property` of a name the model no longer gives.
//!
//! Nothing of the application runs: the types are the ones the migrations (or
//! the database the project is connected to) and the model's code give.

use std::collections::BTreeMap;
use std::path::PathBuf;

use crate::base::{FileEdit, Range, TextEdit, WorkspaceEdit};
use crate::engine::PhpEngine;
use crate::inspect::fixes::{doc_type, line_indent};
use crate::names::FileNames;
use crate::syntax::{LineIndex, ParsedFile};
use crate::types::provider::{AttributeOrigin, LaravelProvider, MagicTarget};

/// One tag: `@property` (or `-read`) `ty $name`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Tag {
    pub read_only: bool,
    pub ty: String,
    pub name: String,
}

impl Tag {
    fn line(&self) -> String {
        let tag = if self.read_only { "@property-read" } else { "@property" };
        format!("{tag} {} ${}", self.ty, self.name)
    }
}

/// The name a `@property`, `@property-read` or `@property-write` line (without its
/// `*`) documents.
fn property_of(line: &str) -> Option<&str> {
    let rest = line.trim().strip_prefix("@property")?;
    let rest = rest.strip_prefix("-read").or_else(|| rest.strip_prefix("-write")).unwrap_or(rest);
    if !rest.starts_with([' ', '\t']) {
        return None;
    }
    let name = rest.split_whitespace().find_map(|word| word.strip_prefix('$'))?;
    Some(name.trim_end_matches([',', '.', ';']))
}

/// The docblock right before byte `at` of `text` (only blank space between), as its
/// bytes.
fn docblock_before(text: &str, at: usize) -> Option<(usize, usize)> {
    let before = text.get(..at)?.trim_end();
    if !before.ends_with("*/") {
        return None;
    }
    let start = before.rfind("/**")?;
    // The last comment is this one, and it is no `/***…` banner.
    let inner = &before[start + 3..before.len() - 2];
    (!inner.contains("*/") && !inner.starts_with('*')).then_some((start, before.len()))
}

/// Whether the class declared at byte `at` of `text` has `@property` tags already.
pub(crate) fn is_annotated(text: &str, at: usize) -> bool {
    docblock_before(text, at)
        .is_some_and(|(start, end)| text[start..end].lines().any(|line| content(line).starts_with("@property")))
}

/// A docblock's line without its frame (`/**`, ` * `, `*/`).
fn content(line: &str) -> &str {
    let line = line.trim();
    let line = line.strip_prefix("/**").unwrap_or(line);
    let line = line.strip_suffix("*/").unwrap_or(line).trim_end();
    let line = line.trim_start();
    line.strip_prefix("* ").or_else(|| line.strip_prefix('*')).unwrap_or(line)
}

/// The change writing `tags` into the docblock of the class declared at byte
/// `at` of `text`: `(start, end, new text)` for those bytes. `None` when the
/// docblock has them as they are.
pub(crate) fn annotated(text: &str, at: usize, tags: &[Tag]) -> Option<(usize, usize, String)> {
    if tags.is_empty() {
        return None;
    }
    let nl = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let indent = line_indent(text, at as u32);
    let frame = |lines: &[String]| {
        let mut out = format!("/**{nl}");
        for line in lines {
            out.push_str(indent);
            out.push_str(if line.is_empty() { " *" } else { " * " });
            out.push_str(line);
            out.push_str(nl);
        }
        out.push_str(indent);
        out.push_str(" */");
        out
    };
    let ours: Vec<String> = tags.iter().map(Tag::line).collect();
    let Some((start, end)) = docblock_before(text, at) else {
        return Some((at, at, format!("{}{nl}{indent}", frame(&ours))));
    };

    let old = &text[start..end];
    let mut lines: Vec<String> = old.lines().map(|line| content(line).to_owned()).collect();
    // The frame's own lines, when they hold nothing.
    if lines.first().is_some_and(|line| line.is_empty()) {
        lines.remove(0);
    }
    if lines.last().is_some_and(|line| line.is_empty()) {
        lines.pop();
    }
    let written = |line: &String| property_of(line).is_some_and(|name| tags.iter().any(|tag| tag.name == name));
    let place = lines.iter().position(written);
    lines.retain(|line| !written(line));
    match place {
        Some(place) => {
            let place = place.min(lines.len());
            lines.splice(place..place, ours);
        }
        None => {
            // After the description, apart from it.
            if lines.last().is_some_and(|last| !last.is_empty() && !last.starts_with('@')) {
                lines.push(String::new());
            }
            lines.extend(ours);
        }
    }
    let new = frame(&lines);
    (new != old).then_some((start, end, new))
}

impl PhpEngine {
    /// The tags of Eloquent model `fqn`, with types as they read at byte `at` of
    /// its file `parsed`: columns first, then accessors, then relations.
    fn model_annotation_tags(&self, fqn: &str, parsed: &ParsedFile, at: u32) -> Vec<Tag> {
        let names = FileNames::resolve(parsed);
        let scope = names.scope_at(at);
        let resolver = self.resolver();
        // Also what the docblock documents already: its tags are written anew.
        let members = LaravelProvider::model_attributes(&resolver, fqn);
        let mut groups: [Vec<Tag>; 3] = Default::default();
        for member in members.iter().filter(|member| !member.is_static) {
            let MagicTarget::Attribute { ty, origin, .. } = &member.target else { continue };
            let (group, read_only) = match origin {
                AttributeOrigin::Column { .. } | AttributeOrigin::Cast { .. } => (0, false),
                AttributeOrigin::Accessor { .. } => (1, true),
                AttributeOrigin::Relation { .. } => (2, true),
                _ => continue,
            };
            groups[group].push(Tag { read_only, ty: doc_type(ty, scope), name: member.name.clone() });
        }
        // The columns as the table has them; what only a cast names comes after.
        let order: Vec<String> = self
            .laravel_model_view(fqn)
            .map(|view| view.columns.into_iter().map(|column| column.name).collect())
            .unwrap_or_default();
        groups[0].sort_by_key(|tag| order.iter().position(|name| *name == tag.name).unwrap_or(usize::MAX));
        let mut tags: Vec<Tag> = Vec::new();
        for tag in groups.into_iter().flatten() {
            if !tags.iter().any(|known| known.name == tag.name) {
                tags.push(tag);
            }
        }
        tags
    }

    /// The edit writing the tags of Eloquent model `class` into its docblock:
    /// its file and the edit. `None` when the docblock has them, and for a class
    /// that is no model of the project.
    pub(crate) fn model_annotations_edit(&self, class: &str) -> Option<(PathBuf, TextEdit)> {
        self.laravel()?;
        let model = self.eloquent_model(class)?;
        let path = self.class_location(&model)?.path;
        if path.to_string_lossy().replace('\\', "/").contains("/vendor/") {
            return None;
        }
        let text = self.text_of(&path)?;
        let parsed = ParsedFile::parse(&path.to_string_lossy(), text.as_str());
        let at = model.class.loc.start;
        let tags = self.model_annotation_tags(model.fqn(), &parsed, at);
        let (start, end, new_text) = annotated(&text, at as usize, &tags)?;
        let lines = LineIndex::new(&text);
        let range = Range { start: lines.pos(start as u32), end: lines.pos(end as u32) };
        Some((path, TextEdit { range, new_text }))
    }

    /// The edit writing the `@property` tags of Eloquent model `class` (of every
    /// model of the project when `None`) into the docblocks of the classes (see
    /// the module documentation). Empty when they are there as they would be
    /// written.
    pub fn laravel_model_annotations(&self, class: Option<&str>) -> Result<WorkspaceEdit, String> {
        self.laravel().ok_or("Not a Laravel project")?;
        let classes = match class {
            Some(class) => {
                self.eloquent_model(class).ok_or_else(|| format!("'{class}' is not an Eloquent model"))?;
                vec![class.to_owned()]
            }
            None => self.laravel_models(),
        };
        let mut files: BTreeMap<PathBuf, Vec<TextEdit>> = BTreeMap::new();
        for class in &classes {
            if let Some((path, edit)) = self.model_annotations_edit(class) {
                files.entry(path).or_default().push(edit);
            }
        }
        Ok(WorkspaceEdit {
            files: files.into_iter().map(|(path, edits)| FileEdit::Edit { path, edits, version: None }).collect(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tag(read_only: bool, ty: &str, name: &str) -> Tag {
        Tag { read_only, ty: ty.to_owned(), name: name.to_owned() }
    }

    /// `text` with the tags written to the class it declares.
    fn write(text: &str, tags: &[Tag]) -> Option<String> {
        let at = text.find("final class").or_else(|| text.find("class")).unwrap();
        let (start, end, new) = annotated(text, at, tags)?;
        Some(format!("{}{new}{}", &text[..start], &text[end..]))
    }

    #[test]
    fn a_class_without_a_docblock_gets_one() {
        let tags = [tag(false, "int", "id"), tag(true, "?User", "author")];
        assert_eq!(
            write("<?php\n\nclass Post extends Model\n{\n}\n", &tags).unwrap(),
            "<?php\n\n/**\n * @property int $id\n * @property-read ?User $author\n */\nclass Post extends Model\n{\n}\n"
        );
        // Indented, and with the file's line ends.
        assert_eq!(
            write("<?php\r\nnamespace A {\r\n    final class Post {}\r\n}\r\n", &tags[..1]).unwrap(),
            "<?php\r\nnamespace A {\r\n    /**\r\n     * @property int $id\r\n     */\r\n    final class Post {}\r\n}\r\n"
        );
        assert_eq!(write("<?php\nclass Post {}\n", &[]), None);
    }

    #[test]
    fn the_tags_join_the_docblock_and_replace_their_own() {
        let tags = [tag(false, "int", "id"), tag(false, "string", "title")];
        let once = write("<?php\n/** A post. */\nclass Post {}\n", &tags).unwrap();
        assert_eq!(
            once,
            "<?php\n/**\n * A post.\n *\n * @property int $id\n * @property string $title\n */\nclass Post {}\n"
        );
        assert!(is_annotated(&once, once.find("class").unwrap()));
        // Nothing to do the second time.
        assert_eq!(write(&once, &tags), None);

        // A type changed and a column came: where the tags were. What the model no
        // longer gives, and every other line, stays.
        let old = "<?php\n/**\n * A post.\n *\n * @property string $id\n * @property string $gone\n * @mixin Builder\n */\nclass Post {}\n";
        assert_eq!(
            write(old, &tags).unwrap(),
            "<?php\n/**\n * A post.\n *\n * @property int $id\n * @property string $title\n * @property string $gone\n * @mixin Builder\n */\nclass Post {}\n"
        );
        // A comment that is no docblock isn't one.
        let plain = write("<?php\n/* note */\nclass Post {}\n", &tags[..1]).unwrap();
        assert_eq!(plain, "<?php\n/* note */\n/**\n * @property int $id\n */\nclass Post {}\n");
    }

    #[test]
    fn the_name_a_tag_documents() {
        assert_eq!(property_of("@property int $id"), Some("id"));
        assert_eq!(property_of("@property-read Collection<int, Post> $posts The posts."), Some("posts"));
        assert_eq!(property_of("@property-write string $secret"), Some("secret"));
        assert_eq!(property_of("@propertyish int $id"), None);
        assert_eq!(property_of("@param int $id"), None);
    }
}
