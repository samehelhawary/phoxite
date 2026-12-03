<?php

// @param callable(): User, then $f()

namespace Types;

/** @param callable(): User $f */
function run(callable $f): void {
    $f()->/*|*/userOnly();
}
