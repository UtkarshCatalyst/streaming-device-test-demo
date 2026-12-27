import SwiftUI

/// Phone app. Every element a test needs has an identifier, and the identifiers match the ones on Android and TV.
@main
struct DemoStreamApp: App {
    var body: some Scene {
        WindowGroup {
            NavigationStack { HomeView() }
                .preferredColorScheme(.dark)
        }
    }
}

struct HomeView: View {
    @State private var rows: [Row] = []
    @State private var failed = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if failed {
                    Text("We could not load the home screen").font(.title2).accessibilityIdentifier("error-message")
                    Button("Try again") { Task { await load() } }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("retry-button")
                }
                ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                    Text(row.title).font(.title3.bold()).accessibilityIdentifier("row-title-\(index)")
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            ForEach(row.items) { item in
                                NavigationLink(value: item) {
                                    Text(item.title).frame(width: 130, height: 80).background(Color.teal.opacity(0.35))
                                        .clipShape(RoundedRectangle(cornerRadius: 10))
                                }
                                .accessibilityIdentifier("tile-\(item.id)")
                            }
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding()
        }
        .navigationTitle("DemoStream")
        .navigationDestination(for: Item.self) { item in
            if item.live == true { LiveView() } else { DetailsView(item: item) }
        }
        .task { if rows.isEmpty { await load() } }
    }

    private func load() async {
        do {
            rows = try await Api.shared.home()
            failed = false
        } catch {
            failed = true
        }
    }
}

struct DetailsView: View {
    let item: Item
    @State private var saved: Bool?

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(item.title).font(.largeTitle.bold()).accessibilityIdentifier("details-title")
            Text(item.synopsis)
            if let saved {
                Button(saved ? "Remove from My List" : "Add to My List") {
                    Task {
                        try? await Api.shared.setSaved(item.id, !saved)
                        await load()
                    }
                }
                .buttonStyle(.borderedProminent)
                .accessibilityIdentifier("mylist-button")
            }
            Spacer()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .task { await load() }
    }

    private func load() async { saved = try? await Api.shared.isSaved(item.id) }
}

struct LiveView: View {
    @State private var live: Live?
    @State private var poll: Poll?
    @State private var result: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if let live {
                Text(live.status).bold().accessibilityIdentifier("live-status")
                Text(live.score).font(.title.bold()).accessibilityIdentifier("live-score")
            }
            if let result {
                Text(result).accessibilityIdentifier("vote-result")
            } else if let poll {
                Text(poll.question).font(.title3).accessibilityIdentifier("vote-question")
                ForEach(Array(poll.options.enumerated()), id: \.offset) { index, option in
                    Button(option) { Task { result = try? await Api.shared.vote(option) } }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("vote-option-\(index)")
                }
            }
            Spacer()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .task {
            // SwiftUI cancels this when the member leaves the screen.
            while !Task.isCancelled {
                if let latest = try? await Api.shared.live() {
                    live = latest
                    if poll == nil { poll = latest.poll }
                }
                try? await Task.sleep(nanoseconds: 500_000_000)
            }
        }
    }
}
