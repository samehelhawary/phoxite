<?php

// array shape key completion
// key: user

namespace Types;

/** @return array{user: User, post: Post} */
function shape(): array { return anything(); }
$s = shape();
$s['/*|*/user'];
