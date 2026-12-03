<?php

// nullsafe chain on ?User

namespace Types;

function f(?User $u): void {
    $u?->fluent()->/*|*/userOnly();
}
