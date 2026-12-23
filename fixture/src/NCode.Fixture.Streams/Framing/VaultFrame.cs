// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture.Streams.Framing;

/// <summary>A part of the secret of a vault that a stream writes at once.</summary>
public readonly struct VaultFrame
{
    /// <summary>Makes a frame of a length.</summary>
    /// <param name="length">The number of bytes the frame holds.</param>
    public VaultFrame(int length) => Length = length;

    /// <summary>The number of bytes the frame holds.</summary>
    public int Length { get; }
}

/// <summary>Called once a stream has written a frame of the pinned secret of a vault.</summary>
/// <param name="frame">The frame the stream wrote.</param>
public delegate void PinnedVaultFrameWrittenToStreamNotificationHandler(VaultFrame frame);
