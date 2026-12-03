<?php

// callable(Post): void of a plain function

namespace Types;

/** @param callable(Post): void $cb */
function walk(callable $cb): void {}
walk(function ($p) {
    $p->/*|*/postOnly();
});
