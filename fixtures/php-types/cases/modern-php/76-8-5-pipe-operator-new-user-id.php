<?php

// 8.5 pipe operator: new User() |> id(...)

namespace Types;

/**
 * @template T
 * @param T $x
 * @return T
 */
function id(mixed $x): mixed { return $x; }
$u = new User() |> id(...);
$u->/*|*/userOnly();
