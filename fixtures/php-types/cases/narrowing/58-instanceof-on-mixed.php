<?php

// instanceof on mixed

namespace Types;

function f(mixed $x): void {
    if ($x instanceof Post) {
        $x->/*|*/postOnly();
    }
}
