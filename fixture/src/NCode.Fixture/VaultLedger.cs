// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture;

/// <summary>Keeps the receipts of <see cref="Vault">vaults</see> in memory, in a <see cref="List{T}"/>.</summary>
/// <seealso cref="List{T}.Add(T)"/>
public class VaultLedger : IVaultLedger
{
    private readonly List<SealReceipt> receipts = [];

    /// <inheritdoc/>
    public event EventHandler<SealReceipt>? Kept;

    /// <inheritdoc cref="Find(string)"/>
    public SealReceipt? this[string label] => Find(label);

    /// <inheritdoc/>
    /// <remarks>The ledger grows until <see cref="Clear"/>.</remarks>
    public virtual void Keep(SealReceipt receipt)
    {
        receipts.Add(receipt);
        Kept?.Invoke(this, receipt);
    }

    /// <inheritdoc/>
    public SealReceipt? Find(string? label = null) =>
        receipts.FindLast(receipt => label is null || receipt.Label == label);

    /// <summary>Forgets every receipt.</summary>
    /// <returns>The number of receipts the ledger held.</returns>
    public virtual int Clear()
    {
        var count = receipts.Count;
        receipts.Clear();
        return count;
    }
}

/// <summary>A ledger that forgets its receipts when it is full.</summary>
/// <param name="capacity">The number of receipts it holds.</param>
public sealed class BoundedVaultLedger(int capacity) : VaultLedger
{
    private int count;

    /// <inheritdoc/>
    /// <remarks>A full ledger forgets every receipt first.</remarks>
    public override void Keep(SealReceipt receipt)
    {
        if (count == capacity)
        {
            Clear();
        }

        count++;
        base.Keep(receipt);
    }

    /// <inheritdoc/>
    public override int Clear()
    {
        count = 0;
        return base.Clear();
    }
}
