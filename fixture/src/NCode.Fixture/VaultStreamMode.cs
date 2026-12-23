// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture.Streams;

/// <summary>How a stream reads the secret of a vault.</summary>
public enum VaultStreamMode
{
    /// <summary>The stream copies the secret.</summary>
    Copy,

    /// <summary>The stream reads the secret where the vault pins it.</summary>
    Pinned,
}
