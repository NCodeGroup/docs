// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture;

/// <summary>Keeps a receipt for each vault an application seals.</summary>
public interface IVaultLedger
{
    /// <summary>Raised after a receipt is kept.</summary>
    event EventHandler<SealReceipt>? Kept;

    /// <summary>Keeps a receipt.</summary>
    /// <param name="receipt">The receipt to keep.</param>
    void Keep(SealReceipt receipt);

    /// <summary>Finds the newest receipt with a label.</summary>
    /// <param name="label">The label, or <see langword="null"/> for any.</param>
    /// <returns>The receipt, or <see langword="null"/> when the ledger holds none.</returns>
    SealReceipt? Find(string? label = null);
}
