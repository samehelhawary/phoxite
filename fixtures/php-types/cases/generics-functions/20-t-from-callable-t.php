<?php

// T from callable(): T

namespace Types;

/**
 * @template T
 * @param callable(): T $f
 * @return T
 */
function call(callable $f): mixed { return $f(); }
call(fn() => new User())->/*|*/userOnly();
