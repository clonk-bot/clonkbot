// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PortraitData as D} from "./PortraitData.sol";

/// @notice Draws a build as SVG. The drawing itself is contracts/art.mjs; build.mjs packs it into PortraitData.
/// The pack is plain text in which some byte values stand for two others (a dictionary), and a few for a colour.
library Portrait {
    /// @notice Nine digits, each below the number of parts in its slot.
    function valid(uint256 digits) internal pure returns (bool) {
        bytes memory limits = D.LIMITS;
        for (uint256 i = 9; i > 0; digits /= 10) if (digits % 10 >= uint8(limits[--i])) return false;
        return digits == 0;
    }

    function _split(uint256 digits) private pure returns (uint256[9] memory d) {
        for (uint256 i = 9; i > 0; digits /= 10) d[--i] = digits % 10;
    }

    /// @notice One JSON object for each part, each with a comma after it.
    function traits(uint256 digits) internal pure returns (string memory out) {
        uint256[9] memory d = _split(digits);
        bytes memory slots = D.SLOTS;
        bytes memory parts = D.PARTS;
        bytes memory limits = D.LIMITS;
        uint256 first;
        for (uint256 i; i < 9; ++i) {
            out = string.concat(out, '{"trait_type":"', _word(slots, i), '","value":"', _word(parts, first + d[i]), '"},');
            first += uint8(limits[i]);
        }
    }

    /// @dev Words are eight bytes each, filled up with spaces.
    function _word(bytes memory list, uint256 at) private pure returns (string memory) {
        uint256 n = 8;
        while (list[at * 8 + n - 1] == " ") --n;
        bytes memory out = new bytes(n);
        for (uint256 i; i < n; ++i) out[i] = list[at * 8 + i];
        return string(out);
    }

    /// @param digits must be valid
    function draw(uint256 digits) internal pure returns (string memory) {
        uint256[9] memory d = _split(digits);
        uint256[256] memory table; // for each byte value, (pointer << 32) | length of what it stands for, or 0 for itself
        bytes memory text = new bytes(D.DICT_TEXT);
        uint256 to;
        assembly ("memory-safe") {
            to := add(text, 32)
        }
        {
            bytes memory dict = D.DICT;
            uint256 code = D.DICT_FROM;
            for (uint256 i; i < dict.length; i += 2) {
                uint256 end = _expand(table, dict, i, i + 2, to);
                while (_taken(code)) ++code;
                table[code++] = (to << 32) | (end - to);
                to = end;
            }
        }
        {
            bytes memory c = D.COLOURS; // 8 tints, 8 x 3 paint shades, 8 x 3 accent shades, 7 glows, seven characters each
            table[1] = _colour(c, d[6]);
            for (uint256 i; i < 3; ++i) {
                table[2 + i] = _colour(c, 8 + d[6] * 3 + i);
                table[5 + i] = _colour(c, 32 + d[7] * 3 + i);
            }
            table[8] = _colour(c, 56 + d[8]);
            bytes memory shoulders = D.SHOULDERS; // left and right, three characters each, for each body
            table[11] = _slice(shoulders, d[1] * 6, 3);
            table[12] = _slice(shoulders, d[1] * 6 + 3, 3);
        }
        bytes memory out = new bytes(D.MAX_SVG);
        bytes memory data = D.DATA;
        bytes memory ends = D.ENDS;
        assembly ("memory-safe") {
            to := add(out, 32)
        }
        uint256 start = to;
        uint256[] memory list = new uint256[](15);
        uint256 n;
        list[n++] = D.SCENE;
        list[n++] = D.BACK + d[4];
        list[n++] = D.DRIVE + d[2];
        list[n++] = D.BODY + d[1];
        list[n++] = D.HEAD + d[0];
        if (d[0] == 4) {
            list[n++] = D.BROW + d[5]; // one round eye and no screen
        } else {
            list[n++] = D.FACE_A;
            list[n++] = D.FACE + d[5];
            list[n++] = D.FACE_B;
            list[n++] = D.FACE + d[5];
            list[n++] = D.FACE_C;
        }
        list[n++] = D.FRONT + d[4];
        list[n++] = D.ARM_A;
        list[n++] = D.END + d[3];
        list[n++] = D.ARM_B;
        list[n++] = D.END + d[3];
        for (uint256 i; i <= n; ++i) {
            uint256 k = i < n ? list[i] : D.CLOSE;
            to = _expand(table, data, k == 0 ? 0 : _u16(ends, k - 1), _u16(ends, k), to);
        }
        assembly ("memory-safe") {
            mstore(out, sub(to, start))
        }
        return string(out);
    }

    /// @dev Bytes that are printed as they are, so no dictionary entry may use them. One bit for each value.
    function _taken(uint256 code) private pure returns (bool) {
        return (D.LITERALS >> code) & 1 == 1;
    }

    function _colour(bytes memory c, uint256 at) private pure returns (uint256) {
        return _slice(c, at * 7, 7);
    }

    function _slice(bytes memory b, uint256 from, uint256 length) private pure returns (uint256 r) {
        assembly ("memory-safe") {
            r := or(shl(32, add(add(b, 32), from)), length)
        }
    }

    function _u16(bytes memory b, uint256 at) private pure returns (uint256) {
        return (uint256(uint8(b[at * 2])) << 8) | uint8(b[at * 2 + 1]);
    }

    /// @dev Writes src[from:to] at `out` and returns where it stopped. The callers' buffers are sized by build.mjs
    /// for the longest drawing there can be.
    function _expand(uint256[256] memory table, bytes memory src, uint256 from, uint256 to, uint256 out) private pure returns (uint256 end) {
        assembly ("memory-safe") {
            end := out
            let p := add(add(src, 32), from)
            let last := add(add(src, 32), to)
            for {} lt(p, last) { p := add(p, 1) } {
                let b := byte(0, mload(p))
                let e := mload(add(table, shl(5, b)))
                switch e
                case 0 {
                    mstore8(end, b)
                    end := add(end, 1)
                }
                default {
                    let n := and(e, 0xffffffff)
                    mcopy(end, shr(32, e), n)
                    end := add(end, n)
                }
            }
        }
    }
}
