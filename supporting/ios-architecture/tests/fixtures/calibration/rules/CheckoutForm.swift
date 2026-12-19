import CheckoutDomain
import SwiftUI

struct CheckoutForm: View {
    @Bindable var model: CheckoutModel
    @FocusState private var focusedField: Field?
    @State private var showingAddress = false
    @State private var showingConfirmation = false
    @State private var selectedSection: SectionID = .items

    enum Field: Hashable { case code, note }
    enum SectionID: Hashable { case items, delivery }

    private var quote: Quote {
        CheckoutPolicy.quote(for: model.cart, promotion: model.promotion)
    }

    var body: some View {
        Form {
            Picker("Section", selection: $selectedSection) {
                Text("Items").tag(SectionID.items)
                Text("Delivery").tag(SectionID.delivery)
            }
            if selectedSection == .items {
                Section("Order") {
                    ForEach(model.cart.items) { item in
                        HStack {
                            Text(item.name)
                            Spacer()
                            Text(item.displayPrice)
                        }
                    }
                    LabeledContent("Total", value: quote.total.formatted(.currency(code: model.currency)))
                }
                Section("Promotion") {
                    TextField("Code", text: $model.code)
                        .focused($focusedField, equals: .code)
                    Button("Apply") { Task { await model.applyPromotion() } }
                        .disabled(model.code.isEmpty || model.isSaving)
                    if let message = model.promotionMessage {
                        Text(message)
                    }
                }
            } else {
                Section("Delivery") {
                    Button("Change address") { showingAddress = true }
                    TextField("Note", text: $model.note, axis: .vertical)
                        .focused($focusedField, equals: .note)
                }
            }
            if let error = model.errorMessage {
                Section { Text(error) }
            }
            Button("Place order") {
                focusedField = nil
                showingConfirmation = true
            }
            .disabled(model.isSaving)
        }
        .navigationTitle(Text("Checkout"))
        .sheet(isPresented: $showingAddress) {
            AddressPicker(selection: $model.address)
        }
        .confirmationDialog("Place this order?", isPresented: $showingConfirmation) {
            Button("Place order") { Task { await model.submit() } }
        }
        .overlay {
            if model.isSaving { ProgressView("Saving") }
        }
    }
}
