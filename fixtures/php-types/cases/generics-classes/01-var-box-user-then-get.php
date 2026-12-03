<?php

// @var Box<User>, then get()

namespace Types;

/** @var Box<User> $b */
$b = anything();
$b->get()->/*|*/userOnly();
