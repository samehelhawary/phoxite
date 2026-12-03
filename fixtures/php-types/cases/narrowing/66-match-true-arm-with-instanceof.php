<?php

// match (true) arm with instanceof

namespace Types;

function f(mixed $x): void {
    match (true) {
        $x instanceof Post => $x->/*|*/postOnly(),
        default => null,
    };
}
