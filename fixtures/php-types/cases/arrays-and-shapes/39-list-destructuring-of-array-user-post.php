<?php

// list destructuring of array{User, Post}

namespace Types;

/** @return array{User, Post} */
function pair(): array { return anything(); }
[$a, $b] = pair();
$b->/*|*/postOnly();
