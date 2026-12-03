<?php

// 8.4 property hook: public User $owner { get }

namespace Types;

class Team {
    private User $o;
    public User $owner {
        get => $this->o;
    }
}
function f(Team $t): void {
    $t->owner->/*|*/userOnly();
}
