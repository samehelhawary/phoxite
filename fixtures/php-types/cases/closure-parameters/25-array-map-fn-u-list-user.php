<?php

// array_map(fn($u), list<User>)

namespace Types;

/** @var list<User> $l */
$l = anything();
array_map(fn($u) => $u->/*|*/userOnly(), $l);
