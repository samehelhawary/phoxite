<?php

// literal array key completion
// key: alpha

namespace Types;

$a = ['alpha' => new User(), 'beta' => new Post()];
$a['/*|*/alpha'];
