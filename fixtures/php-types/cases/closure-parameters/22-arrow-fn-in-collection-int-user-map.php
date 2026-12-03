<?php

// arrow fn in Collection<int, User>::map

namespace Types;

/** @var Collection<int, User> $c */
$c = anything();
$c->map(fn($u) => $u->/*|*/userOnly());
