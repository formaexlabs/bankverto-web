'use client';
import {createContext} from 'react';

// Pages can keep their standalone navigation while the persistent shell owns
// the single active instance during application transitions.
export const NavigationContext=createContext(false);
