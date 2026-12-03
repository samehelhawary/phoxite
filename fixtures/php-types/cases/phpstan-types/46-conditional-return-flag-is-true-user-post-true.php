<?php

// conditional return: ($flag is true ? User : Post), true
// absent: postOnly

namespace Types;

/** @return ($flag is true ? User : Post) */
function pick(bool $flag): object { return anything(); }
pick(true)->/*|*/userOnly();
