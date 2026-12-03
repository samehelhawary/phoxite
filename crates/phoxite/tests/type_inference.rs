//! Type inference on the cases of `fixtures/php-types`: generics, closure parameters,
//! shapes, PHPStan's types, narrowing and the syntax of the latest PHP versions.
//!
//! Each file of `cases/` has one caret, `/*|*/`, before a member only one class has (the
//! classes are in `prelude.php`). The engine must offer that member there, offer none of
//! the members its `// absent:` line names, and go from the member to its declaration:
//! that is how a case says what type it expects without naming how the type is shown. A
//! case with a `// key:` line has its caret in an array key instead, and expects that key
//! offered.
//!
//! `cargo test -p phoxite --test type_inference`

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use phoxite::base::{CancellationToken, DocId, IdeEvent, Pos, SharedSink};
use phoxite::engine::{CACHE_SUBDIR, EngineConfig, PhpEngine};
use phoxite::project::LayoutConfig;
use phoxite::stubs::StubFilter;

const CARET: &str = "/*|*/";

/// The cases the engine doesn't pass yet, by number. One that passes must leave the list.
const KNOWN_GAPS: [u32; 7] = [17, 25, 26, 43, 45, 54, 76];

struct Case {
    number: u32,
    /// `group/file`, as the report names it.
    name: String,
    /// The source without its caret.
    text: String,
    caret: Pos,
    /// The member, or the array key, expected at the caret.
    expected: String,
    key: bool,
    absent: Vec<String>,
}

fn fixture() -> PathBuf {
    dunce::canonicalize(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/php-types")).unwrap()
}

/// What follows `// <tag>:` on a line of `source`.
fn header<'a>(source: &'a str, tag: &str) -> Option<&'a str> {
    let prefix = format!("// {tag}:");
    source.lines().find_map(|line| line.strip_prefix(prefix.as_str())).map(str::trim)
}

fn cases() -> Vec<Case> {
    let root = fixture().join("cases");
    let mut files = Vec::new();
    for group in std::fs::read_dir(&root).unwrap().flatten() {
        for file in std::fs::read_dir(group.path()).unwrap().flatten() {
            files.push(file.path());
        }
    }
    let mut cases: Vec<Case> = files
        .iter()
        .map(|path| {
            let name = path.strip_prefix(&root).unwrap().to_string_lossy().replace('\\', "/");
            let file = path.file_name().unwrap().to_string_lossy();
            let number =
                file.split('-').next().and_then(|n| n.parse().ok()).unwrap_or_else(|| panic!("{name}: a number"));
            let source = std::fs::read_to_string(path).unwrap().replace("\r\n", "\n");
            let at = source.find(CARET).unwrap_or_else(|| panic!("{name}: a caret"));
            let text = format!("{}{}", &source[..at], &source[at + CARET.len()..]);
            let line = text[..at].matches('\n').count() as u32;
            let col = text[..at].rsplit('\n').next().unwrap_or_default().encode_utf16().count() as u32;
            let after: String = text[at..].chars().take_while(|c| c.is_alphanumeric() || *c == '_').collect();
            let key = header(&source, "key");
            Case {
                number,
                name,
                caret: Pos::new(line, col),
                expected: key.or(header(&source, "expect")).map_or(after, str::to_owned),
                key: key.is_some(),
                absent: header(&source, "absent")
                    .map(|names| names.split(',').map(|name| name.trim().to_owned()).collect())
                    .unwrap_or_default(),
                text,
            }
        })
        .collect();
    cases.sort_by_key(|case| case.number);
    cases
}

/// A completion's label as the name alone: `$name`, `name()` and `'name'` are `name`.
fn bare(label: &str) -> &str {
    let label = label.trim().trim_start_matches('$');
    label.split('(').next().unwrap_or(label).trim_matches(|c| matches!(c, '\'' | '"' | '[' | ']'))
}

struct Project {
    engine: Arc<PhpEngine>,
    root: PathBuf,
    _folders: (tempfile::TempDir, tempfile::TempDir),
}

impl Project {
    /// A project holding the prelude alone: a case is opened as a document of its own, so
    /// that what one case declares isn't there for another.
    fn open() -> Self {
        let folder = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(folder.path()).unwrap();
        std::fs::copy(fixture().join("prelude.php"), root.join("prelude.php")).unwrap();
        let cache = tempfile::tempdir().unwrap();
        let config = EngineConfig {
            cache_dir: cache.path().join(CACHE_SUBDIR),
            layout: LayoutConfig { root: root.clone(), ..LayoutConfig::default() },
            stubs: StubFilter::default(),
        };
        let sink: SharedSink = Arc::new(|_: IdeEvent| {});
        let engine = PhpEngine::open(config, sink).unwrap();
        assert!(engine.wait_idle(Duration::from_secs(120)), "the fixture indexes");
        Self { engine, root, _folders: (folder, cache) }
    }

    /// What `case` gets wrong; nothing when it passes.
    fn problems(&self, case: &Case) -> Vec<String> {
        let path = self.root.join("case.php");
        let doc = DocId(case.number);
        self.engine.document_opened(doc, &path, 1, &case.text);
        let mut problems = Vec::new();

        let offered = self.engine.completion(doc, case.caret, None, &CancellationToken::new());
        let offered: Vec<String> = offered
            .map(|found| found.items.iter().map(|item| bare(&item.label).to_owned()).collect())
            .unwrap_or_default();
        if !offered.contains(&case.expected) {
            problems.push(format!("`{}` is not offered", case.expected));
        }
        for name in case.absent.iter().filter(|name| offered.contains(name)) {
            problems.push(format!("`{name}` is offered"));
        }

        if !case.key {
            let inside = Pos::new(case.caret.line, case.caret.col + 1);
            let declaration = format!("function {}(", case.expected);
            let found = self.engine.definition(doc, inside).unwrap_or_default();
            let declared = found.iter().any(|target| {
                let text = if target.path == path {
                    case.text.clone()
                } else {
                    std::fs::read_to_string(&target.path).unwrap_or_default()
                };
                text.lines().nth(target.range.start.line as usize).is_some_and(|line| line.contains(&declaration))
            });
            if !declared {
                problems.push(format!("goto doesn't reach `{declaration})`: {} target(s)", found.len()));
            }
        }
        self.engine.document_closed(doc);
        problems
    }
}

#[test]
fn every_case_infers_its_type() {
    let cases = cases();
    assert!(cases.len() >= 78, "{} cases", cases.len());
    let project = Project::open();
    let mut failures = Vec::new();
    for case in &cases {
        let problems = project.problems(case);
        let known = KNOWN_GAPS.contains(&case.number);
        match (problems.is_empty(), known) {
            (true, false) | (false, true) => {}
            (true, true) => failures.push(format!("{}: passes now, take it out of KNOWN_GAPS", case.name)),
            (false, false) => failures.push(format!("{}: {}", case.name, problems.join("; "))),
        }
    }
    assert!(failures.is_empty(), "{} of {} cases:\n{}", failures.len(), cases.len(), failures.join("\n"));
}
