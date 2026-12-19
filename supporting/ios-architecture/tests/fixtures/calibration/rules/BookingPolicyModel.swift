import BookingDomain
import Observation

@Observable
final class BookingPolicyModel {
    var draft: BookingDraft
    var selectedTab: Tab = .details
    var selectedGuest: Guest.ID?
    var searchText = ""
    var isShowingGuests = false
    var isShowingDiscardConfirmation = false
    private(set) var isLoading = false
    private(set) var isSaving = false
    private(set) var errorMessage: String?
    private(set) var validation: BookingValidation?
    private(set) var guests: [Guest] = []
    private(set) var path: [BookingRoute] = []

    enum Tab { case details, guests, summary }

    private let client: any BookingClient
    private let clock: any BookingClock
    private let initialDraft: BookingDraft

    init(draft: BookingDraft, client: any BookingClient, clock: any BookingClock) {
        self.draft = draft
        self.initialDraft = draft
        self.client = client
        self.clock = clock
    }

    var visibleGuests: [Guest] {
        let matching = guests.filter {
            searchText.isEmpty || $0.displayName.localizedCaseInsensitiveContains(searchText)
        }
        return matching.sorted { $0.displayName < $1.displayName }
    }

    var canPressSave: Bool { !isSaving && !isLoading && !draft.title.isEmpty }

    func loadGuests() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            guests = try await client.guests()
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func addSelectedGuest() {
        guard let selectedGuest else { return }
        draft.guestIDs.insert(selectedGuest)
        self.selectedGuest = nil
        isShowingGuests = false
    }

    func save() async {
        guard !isSaving else { return }
        if draft.start.timeIntervalSince(clock.now) < 24 * 60 * 60 {
            validation = .invalid(.minimumNotice)
        } else if draft.guestIDs.count > 8 && draft.roomType != .conference {
            validation = .invalid(.roomCapacity)
        } else if draft.end <= draft.start || draft.end.timeIntervalSince(draft.start) > 4 * 60 * 60 {
            validation = .invalid(.duration)
        } else {
            validation = .valid
        }
        guard validation?.isValid == true else {
            selectedTab = .details
            return
        }
        isSaving = true
        defer { isSaving = false }
        do {
            let booking = try await client.save(draft)
            errorMessage = nil
            path.append(.confirmation(booking.id))
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func close() {
        if draft == initialDraft {
            path.removeAll()
        } else {
            isShowingDiscardConfirmation = true
        }
    }

    func discardChanges() {
        draft = initialDraft
        path.removeAll()
        isShowingDiscardConfirmation = false
    }
}
