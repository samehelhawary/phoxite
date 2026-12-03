<?php

// array shape value: array{user: User, post: Post}

namespace Types;

/** @return array{user: User, post: Post} */
function shape(): array { return anything(); }
shape()['post']->/*|*/postOnly();
