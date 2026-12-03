<?php

// generic static factory Box::of(new Post())

namespace Types;

$b = Box::of(new Post());
$b->get()->/*|*/postOnly();
