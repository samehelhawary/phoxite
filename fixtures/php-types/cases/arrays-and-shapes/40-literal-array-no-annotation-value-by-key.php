<?php

// literal array, no annotation: value by key

namespace Types;

$a = ['u' => new User(), 'p' => new Post()];
$a['p']->/*|*/postOnly();
