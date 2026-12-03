<?php

// assert($x instanceof User)

namespace Types;

function f(mixed $x): void {
    assert($x instanceof User);
    $x->/*|*/userOnly();
}
