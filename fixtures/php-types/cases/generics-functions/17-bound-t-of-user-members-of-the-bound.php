<?php

// bound: T of User, members of the bound

namespace Types;

/**
 * @template T of User
 * @param T $x
 */
function bound(mixed $x): void {
    $x->/*|*/userOnly();
}
