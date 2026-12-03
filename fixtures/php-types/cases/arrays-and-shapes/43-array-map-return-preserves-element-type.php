<?php

// array_map return preserves element type

namespace Types;

/** @var list<Post> $posts */
$posts = anything();
$users = array_map(fn(Post $p) => new User(), $posts);
$users[0]->/*|*/userOnly();
