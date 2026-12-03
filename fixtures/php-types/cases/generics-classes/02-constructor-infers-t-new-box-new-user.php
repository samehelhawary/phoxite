<?php

// constructor infers T: new Box(new User())

namespace Types;

$b = new Box(new User());
$b->get()->/*|*/userOnly();
