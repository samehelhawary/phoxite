<?php

// foreach over Generator<int, User>

namespace Types;

/** @return \Generator<int, User> */
function gen(): \Generator { yield new User(); }
foreach (gen() as $u) {
    $u->/*|*/userOnly();
}
