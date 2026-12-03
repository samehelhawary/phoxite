<?php

// subclass narrowing: User to Admin

namespace Types;

function f(User $x): void {
    if ($x instanceof Admin) {
        $x->/*|*/adminOnly();
    }
}
