<?php

// && short-circuit: $x instanceof User && $x->

namespace Types;

function f(mixed $x): bool {
    return $x instanceof User && $x->/*|*/userOnly() === null;
}
