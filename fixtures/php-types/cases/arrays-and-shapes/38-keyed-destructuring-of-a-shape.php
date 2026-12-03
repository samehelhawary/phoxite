<?php

// keyed destructuring of a shape

namespace Types;

/** @return array{user: User, post: Post} */
function shape(): array { return anything(); }
['post' => $p] = shape();
$p->/*|*/postOnly();
