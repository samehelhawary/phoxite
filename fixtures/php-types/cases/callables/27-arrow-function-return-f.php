<?php

// arrow function return: $f()

namespace Types;

$f = fn() => new User();
$f()->/*|*/userOnly();
