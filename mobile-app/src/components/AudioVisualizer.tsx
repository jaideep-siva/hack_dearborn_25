import React from 'react';

// AudioVisualizer intentionally disabled: this component previously rendered
// multi-bar visualizations that produced unwanted vertical bars on the right.
// The small meter next to the Start Mic button (in SceneScreen) remains and
// is untouched. This component now returns null to avoid additional visuals.

export default function AudioVisualizer(_props: any) {
  return null;
}
