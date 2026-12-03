<?php

// foreach over User[]

namespace Types;

/** @param User[] $xs */
function f(array $xs): void {
    foreach ($xs as $x) { $x->/*|*/userOnly(); }
}
