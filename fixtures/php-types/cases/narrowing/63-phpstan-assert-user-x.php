<?php

// @phpstan-assert User $x

namespace Types;

/** @phpstan-assert User $x */
function assertUser(mixed $x): void {}
function f(mixed $x): void {
    assertUser($x);
    $x->/*|*/userOnly();
}
