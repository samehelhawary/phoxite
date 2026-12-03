<?php

// array_filter keeps element type

namespace Types;

/** @var list<Post> $l */
$l = anything();
$kept = array_filter($l);
foreach ($kept as $p) { $p->/*|*/postOnly(); }
