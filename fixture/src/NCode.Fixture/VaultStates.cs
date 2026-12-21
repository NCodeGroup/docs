// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture;

/// <summary>The states of a vault.</summary>
[Flags]
public enum VaultStates
{
    /// <summary>The vault holds nothing.</summary>
    None = 0,

    /// <summary>The vault holds its secret.</summary>
    Sealed = 1,

    /// <summary>The vault is being read.</summary>
    Reading = 1 << 1,

    /// <summary>The vault holds its secret and is being read.</summary>
    [Obsolete("Combine Sealed and Reading.")]
    SealedAndReading = Sealed | Reading,
}
