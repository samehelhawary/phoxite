<?php

// foreach over IteratorAggregate<int, User>

namespace Types;

/** @var Collection<int, User> $c */
$c = anything();
foreach ($c as $u) {
    $u->/*|*/userOnly();
}
