<?php

// value-of<array{a: User}>

namespace Types;

/** @return value-of<array{a: User}> */
function valueOf(): mixed { return anything(); }
valueOf()->/*|*/userOnly();
