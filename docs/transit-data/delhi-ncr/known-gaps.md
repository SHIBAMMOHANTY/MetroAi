# Delhi NCR Metro (`delhi-ncr`) — Known Gaps

1. **Multi-Line Interchange Walk Geometry**: Major interchanges (e.g., Rajiv Chowk, Kashmere Gate, Hauz Khas) require surveyed `indoor_nodes` / `indoor_edges`; currently `indoorRouting: false`.
2. **Platform Assignments**: Static schedule feeds do not guarantee real-time platform overrides; marked `unavailable`.
3. **Live Train / Delay Telemetry**: No live DMRC feed connected without portal/partner API key.
4. **Crowd / Coach Occupancy**: Unavailable without authorized operator occupancy feed.
5. **Fare & Ticketing**: No authorized DMRC QR/NCMC ticketing integration; ticketing shows unconfirmed empty state.
