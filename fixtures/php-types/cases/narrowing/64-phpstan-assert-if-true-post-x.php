<?php

// @phpstan-assert-if-true Post $x

namespace Types;

/** @phpstan-assert-if-true Post $x */
function isPost(mixed $x): bool { return $x instanceof Post; }
function f(mixed $x): void {
    if (isPost($x)) {
        $x->/*|*/postOnly();
    }
}
