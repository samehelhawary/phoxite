<?php

// else branch of instanceof on User|Post
// absent: userOnly

namespace Types;

function f(User|Post $x): void {
    if ($x instanceof User) {
        return;
    } else {
        $x->/*|*/postOnly();
    }
}
