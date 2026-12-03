<?php

// conditional return, false
// absent: userOnly

namespace Types;

/** @return ($flag is true ? User : Post) */
function pick(bool $flag): object { return anything(); }
pick(false)->/*|*/postOnly();
