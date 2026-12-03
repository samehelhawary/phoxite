<?php

// named arguments pick the right template
// absent: userOnly

namespace Types;

/**
 * @template A
 * @template B
 * @param A $a
 * @param B $b
 * @return B
 */
function second(mixed $a, mixed $b): mixed { return $b; }
second(b: new Post(), a: new User())->/*|*/postOnly();
