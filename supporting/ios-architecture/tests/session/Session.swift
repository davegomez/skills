enum Session: Equatable, Sendable {
    case out, pending(Substring), granted

    func applying(_ event: Substring) -> Self {
        let parts = event.split(separator: ":")
        switch parts[0] {
        case "begin": return .pending(parts[1])
        case "cancel", "signOut": return .out
        case "success", "failure":
            guard self == .pending(parts[1]) else { return self }
            return parts[0] == "success" ? .granted : .out
        default: fatalError("Unknown synthetic event")
        }
    }
}

while let line = readLine() {
    var state = Session.out
    let states = line.split(separator: " ").map { event in
        state = state.applying(event)
        switch state {
        case .out: return "out"
        case .pending(let id): return "pending:\(id)"
        case .granted: return "granted"
        }
    }
    print(states.joined(separator: " "))
}
