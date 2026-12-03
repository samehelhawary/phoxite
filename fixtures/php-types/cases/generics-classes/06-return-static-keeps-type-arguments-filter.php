<?php

// @return static keeps type arguments (filter)

namespace Types;

/** @var Collection<int, User> $c */
$c = anything();
$c->filter(fn(User $u) => true)->first()->/*|*/userOnly();
