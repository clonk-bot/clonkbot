// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Portrait} from "./Portrait.sol";

/// @title clonkbot
/// @notice Robots, race times, check-ins and signposts for clonkbot.
/// No owner, no admin, no fee, no upgrade. It cannot receive ETH and it never calls another contract, apart from the
/// receiver check that ERC-721 makes in safeTransferFrom.
contract Clonkbot is ERC721Enumerable {
    using Strings for uint256;

    error BadBuild();
    error BadName();
    error AlreadyMinted();
    error BadCourse();
    error BadTime();
    error NotFaster();
    error NotOnBoard();
    error AlreadyToday();
    error BadBeacon();

    event Minted(uint256 indexed digits, address indexed maker, string name);
    event Run(address indexed player, uint256 indexed course, uint256 indexed week, uint256 ms, uint256 digits);
    event CheckIn(address indexed player, uint256 day, uint256 streak);
    event BeaconPlaced(address indexed author, int16 x, int16 z, uint8 phrase, uint8 word);

    constructor() ERC721("clonkbot", "CLONK") {}

    /* ---------------------------------------------------------------- robots
       A token's id is the nine digits of its build read as a number, so a build can be minted once. */

    struct Robot {
        uint256 digits;
        string name;
        address maker;
        uint256 mintedAt;
    }

    struct Plate {
        bytes24 name;
        uint64 mintedAt;
        address maker;
    }

    mapping(uint256 digits => Plate) private _plates;

    /// @param name a to z, 0 to 9 and _, at most 24 characters
    /// @param digits the build: head, body, drive, arms, add-on, face, paint, accent, glow
    function mint(string calldata name, uint256 digits) external {
        if (!Portrait.valid(digits)) revert BadBuild();
        if (_ownerOf(digits) != address(0)) revert AlreadyMinted();
        bytes calldata b = bytes(name);
        if (b.length == 0 || b.length > 24) revert BadName();
        for (uint256 i; i < b.length; ++i) {
            bytes1 c = b[i];
            if (!((c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "_")) revert BadName();
        }
        _plates[digits] = Plate(bytes24(b), uint64(block.timestamp), msg.sender);
        _mint(msg.sender, digits); // no callback, so nothing can call back in here
        emit Minted(digits, msg.sender, name);
    }

    /// @notice One minted robot, or an owner of zero when nobody has minted it.
    function robot(uint256 digits) external view returns (address owner, Robot memory r) {
        owner = _ownerOf(digits);
        if (owner != address(0)) r = _robot(digits);
    }

    /// @notice The robots an address owns, latest first, at most 100 at a time.
    function robotsOf(address owner, uint256 offset, uint256 limit) external view returns (Robot[] memory page, uint256 total) {
        total = balanceOf(owner);
        uint256 left = offset < total ? total - offset : 0;
        page = new Robot[](_min(_min(limit, 100), left));
        for (uint256 i; i < page.length; ++i) page[i] = _robot(tokenOfOwnerByIndex(owner, left - 1 - i));
    }

    /// @notice The picture of any build, minted or not, as SVG.
    function picture(uint256 digits) public pure returns (string memory) {
        if (!Portrait.valid(digits)) revert BadBuild();
        return Portrait.draw(digits);
    }

    function tokenURI(uint256 digits) public view override returns (string memory) {
        _requireOwned(digits);
        string memory code = string.concat(_name(digits), "-", _nine(digits));
        return string.concat(
            "data:application/json;base64,",
            Base64.encode(
                abi.encodePacked(
                    '{"name":"',
                    code,
                    '","description":"A robot built in the clonkbot workshop, drawn by its contract. Its build code is ',
                    code,
                    '.","image":"data:image/svg+xml;base64,',
                    Base64.encode(bytes(Portrait.draw(digits))),
                    '","attributes":[',
                    Portrait.traits(digits),
                    '{"display_type":"date","trait_type":"Minted","value":',
                    uint256(_plates[digits].mintedAt).toString(),
                    "}]}"
                )
            )
        );
    }

    function _robot(uint256 digits) private view returns (Robot memory) {
        Plate storage p = _plates[digits];
        return Robot(digits, _name(digits), p.maker, p.mintedAt);
    }

    function _name(uint256 digits) private view returns (string memory) {
        bytes24 raw = _plates[digits].name;
        uint256 n;
        while (n < 24 && raw[n] != 0) ++n;
        bytes memory out = new bytes(n);
        for (uint256 i; i < n; ++i) out[i] = raw[i];
        return string(out);
    }

    function _nine(uint256 digits) private pure returns (string memory) {
        bytes memory out = new bytes(9);
        for (uint256 i = 9; i > 0; digits /= 10) out[--i] = bytes1(uint8(48 + digits % 10));
        return string(out);
    }

    /* ---------------------------------------------------------------- time trials
       Times are reported by each player's browser. This contract only refuses what no robot could drive.
       A week starts on Monday at 00:00 UTC. Each course keeps the twenty best players of each week. */

    struct Row {
        address player;
        uint32 ms;
        uint32 digits;
    }

    uint256 private constant ROWS = 20;
    mapping(uint256 week => mapping(uint256 course => Row[ROWS])) private _boards;

    function submitRun(uint256 course, uint256 ms, uint256 digits) external {
        if (course > 2) revert BadCourse();
        if (ms < (course == 0 ? 80_000 : course == 1 ? 22_000 : 18_000) || ms >= 1 hours * 1000) revert BadTime();
        if (!Portrait.valid(digits)) revert BadBuild();
        uint256 week = currentWeek();
        Row[ROWS] storage rows = _boards[week][course];
        uint256 at = ROWS; // where the new row goes
        uint256 gap = ROWS; // the row that makes room for it: the player's old one, else the first empty one
        for (uint256 i; i < ROWS; ++i) {
            Row memory r = rows[i];
            bool same = r.player == msg.sender;
            if (same && ms >= r.ms) revert NotFaster();
            if (at == ROWS && (r.player == address(0) || ms < r.ms)) at = i;
            if (same || r.player == address(0)) {
                gap = i;
                break;
            }
        }
        if (at == ROWS) revert NotOnBoard();
        for (uint256 i = gap == ROWS ? ROWS - 1 : gap; i > at; --i) rows[i] = rows[i - 1];
        rows[at] = Row(msg.sender, uint32(ms), uint32(digits));
        emit Run(msg.sender, course, week, ms, digits);
    }

    /// @notice Weeks since Monday 5 January 1970.
    function currentWeek() public view returns (uint256) {
        return (block.timestamp - 4 days) / 7 days;
    }

    function board(uint256 course, uint256 week) public view returns (Row[] memory rows) {
        Row[ROWS] storage all = _boards[week][course];
        uint256 n;
        while (n < ROWS && all[n].player != address(0)) ++n;
        rows = new Row[](n);
        for (uint256 i; i < n; ++i) rows[i] = all[i];
    }

    /// @param endsAt in seconds, when the next week starts
    function boardNow(uint256 course) external view returns (uint256 week, uint256 endsAt, Row[] memory rows) {
        week = currentWeek();
        endsAt = (week + 1) * 7 days + 4 days;
        rows = board(course, week);
    }

    /* ---------------------------------------------------------------- daily check-in, in UTC days */

    struct Streak {
        uint32 day;
        uint32 current;
        uint32 best;
        uint32 total;
    }

    mapping(address player => Streak) private _streaks;

    function checkIn() external {
        Streak memory s = _streaks[msg.sender];
        uint32 day = uint32(block.timestamp / 1 days);
        if (s.day == day) revert AlreadyToday();
        s.current = s.day + 1 == day ? s.current + 1 : 1;
        s.day = day;
        if (s.current > s.best) s.best = s.current;
        ++s.total;
        _streaks[msg.sender] = s;
        emit CheckIn(msg.sender, day, s.current);
    }

    /// @notice A streak that was not kept up yesterday or today reads as 0.
    function streakOf(address player) external view returns (uint256 current, uint256 best, uint256 total, bool today) {
        Streak memory s = _streaks[player];
        uint256 day = block.timestamp / 1 days;
        today = s.day == day;
        return (s.day + 1 >= day ? s.current : 0, s.best, s.total, today);
    }

    /* ---------------------------------------------------------------- beacons
       One for each address, kept in a two-way list from new to old, so replacing one leaves no hole to page over. */

    struct Beacon {
        address author;
        int16 x;
        int16 z;
        uint8 phrase;
        uint8 word;
        uint48 at;
    }

    struct Link {
        address older;
        address newer;
    }

    mapping(address author => Beacon) private _beacons;
    mapping(address author => Link) private _links; // the entry of address zero holds the two ends
    uint256 public beaconCount;

    /// @param x metres east, @param z metres south, both within the island's map
    /// @param phrase 0 to 11, @param word 0 to 23, from the lists the site ships with
    function placeBeacon(int16 x, int16 z, uint8 phrase, uint8 word) external {
        if (x < -640 || x > 640 || z < -640 || z > 640 || phrase > 11 || word > 23) revert BadBeacon();
        if (_beacons[msg.sender].author == address(0)) {
            ++beaconCount;
        } else {
            Link memory old = _links[msg.sender];
            _links[old.newer].older = old.older;
            _links[old.older].newer = old.newer;
        }
        address head = _links[address(0)].older;
        _links[msg.sender] = Link(head, address(0));
        _links[head].newer = msg.sender;
        _links[address(0)].older = msg.sender;
        _beacons[msg.sender] = Beacon(msg.sender, x, z, phrase, word, uint48(block.timestamp));
        emit BeaconPlaced(msg.sender, x, z, phrase, word);
    }

    /// @notice Newest first, at most 200 at a time.
    /// @param afterAuthor zero for the first page, then the author of the last beacon you have
    function beacons(address afterAuthor, uint256 limit) external view returns (Beacon[] memory page) {
        page = new Beacon[](_min(_min(limit, 200), beaconCount));
        uint256 n;
        for (address a = _links[afterAuthor].older; a != address(0) && n < page.length; a = _links[a].older) page[n++] = _beacons[a];
        assembly ("memory-safe") {
            mstore(page, n)
        }
    }

    function _min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }
}
