// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture;

/// <summary>Says that a vault was sealed, and never what it holds.</summary>
/// <param name="Label">The name the application gave the vault.</param>
/// <param name="Length">The number of bytes the vault holds.</param>
public sealed record SealReceipt(string Label, int Length)
{
    /// <summary>What the vault was doing when the receipt was written.</summary>
    public VaultStates States { get; init; } = VaultStates.Sealed;
}
