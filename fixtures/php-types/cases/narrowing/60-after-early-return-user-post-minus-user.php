<?php

// after early return: User|Post minus User
// absent: userOnly

namespace Types;

function f(User|Post $x): void {
    if ($x instanceof User) {
        return;
    }
    $x->/*|*/postOnly();
}
