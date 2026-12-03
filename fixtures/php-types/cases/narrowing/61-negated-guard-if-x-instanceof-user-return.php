<?php

// negated guard: if (!$x instanceof User) return

namespace Types;

function f(mixed $x): void {
    if (!$x instanceof User) {
        return;
    }
    $x->/*|*/userOnly();
}
