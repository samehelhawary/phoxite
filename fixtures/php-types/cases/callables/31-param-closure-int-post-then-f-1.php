<?php

// @param \Closure(int): Post, then $f(1)

namespace Types;

/** @param \Closure(int): Post $f */
function run2(\Closure $f): void {
    $f(1)->/*|*/postOnly();
}
