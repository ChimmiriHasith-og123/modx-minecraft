name: Bug Report
description: Report a bug or compatibility issue in MODX
title: "[Bug]: "
labels: ["bug"]
body:
  - type: textarea
    id: description
    attributes:
      label: What happened?
      description: Clear description of the bug.
    validations:
      required: true
  - type: textarea
    id: steps
    attributes:
      label: Steps to reproduce
      placeholder: |
        1. Open Explore
        2. Search for...
        3. Click...
    validations:
      required: true
  - type: dropdown
    id: area
    attributes:
      label: Area
      options:
        - Explore / Unified Search
        - Dependency Resolver
        - Studio / Import & Export
        - AI Builder
        - Guide & Journey
        - My Mods / Recall
        - MODX Doctor
        - Settings / Themes / Sound
        - Other
  - type: input
    id: env
    attributes:
      label: Minecraft Version / Loader / Browser
      placeholder: "e.g. MC 1.21.1, Fabric, Chrome 131"
