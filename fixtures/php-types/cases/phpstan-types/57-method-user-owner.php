<?php

// @method User owner()

namespace Types;

/** @method User owner() */
class Magic {}
(new Magic())->owner()->/*|*/userOnly();
